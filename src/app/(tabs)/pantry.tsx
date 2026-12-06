import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Image,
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
  IngredientPhotoModal,
  IngredientThumbnail,
} from "../../components/ui";
import { APP_CONFIG } from "../../config/app.config";
import {
  getDaysUntilExpiry,
  isExpiringSoon,
} from "../../core/engine/recommender";
import {
  convertMarmiteQuantity,
  formatDisplayQuantity,
  isItalicUnit,
  isMarmiteUnit,
  MARMITE_UNIT_OPTIONS,
  MarmiteUnit,
  normalizeUnitKey,
} from "../../core/engine/units";
import { Ingredient, PantryItem } from "../../core/interfaces/types";
import { DEMO_SEED } from "../../data";
import { formatUnit, translate } from "../../i18n";
import { useAppStore } from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import {
  getAllIngredients,
  getIngredientById,
  getResolvedIngredientPriceHTG,
  useKitchenStore,
} from "../../store/useKitchenStore";
import { useThemeColors } from "../../theme/useThemeColors";

const CUSTOM_UNIT_OPTIONS = [
  "ti_mamit",
  "doum",
  "gwo_mamit",
  "inite",
  "pòsyon",
  "kuyè",
  "liv",
] as const;

const FRESHNESS_OPTIONS: Array<{
  days: number | null;
  i18nKey: string;
}> = [
  { days: null, i18nKey: "freshnessNone" },
  { days: 3, i18nKey: "freshness3d" },
  { days: 7, i18nKey: "freshness7d" },
  { days: 14, i18nKey: "freshness14d" },
];

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

interface PantryQuantityInputProps {
  quantity: number;
  onCommit: (nextQty: number) => void;
  onRemove: () => void;
}

function PantryQuantityInput({
  quantity,
  onCommit,
  onRemove,
}: PantryQuantityInputProps) {
  const [draft, setDraft] = useState(String(quantity));

  useEffect(() => {
    setDraft(String(quantity));
  }, [quantity]);

  const commitValue = () => {
    const cleaned = draft.replace(",", ".").trim();
    if (!cleaned) {
      setDraft(String(quantity));
      return;
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) {
      setDraft(String(quantity));
      return;
    }
    if (parsed <= 0) {
      onRemove();
      return;
    }
    const rounded = Number(parsed.toFixed(2));
    if (rounded !== quantity) {
      onCommit(rounded);
    } else {
      setDraft(String(quantity));
    }
  };

  return (
    <TextInput
      value={draft}
      onChangeText={setDraft}
      onEndEditing={commitValue}
      onSubmitEditing={commitValue}
      keyboardType="decimal-pad"
      selectTextOnFocus
      returnKeyType="done"
      className="min-w-[52px] px-2 py-1 rounded-lg bg-surface border border-border text-sm font-extrabold text-ink text-center"
    />
  );
}

export default function PantryScreen() {
  const locale = useAppStore((s) => s.locale);
  const weightGoal = useAppStore((s) => s.weightGoal);
  const restrictions = useAppStore((s) => s.restrictions);
  const doumInTiMamit = useAppStore((s) => s.doumInTiMamit);
  const setDailyBudgetHTG = useAppStore((s) => s.setDailyBudgetHTG);

  const pantry = useKitchenStore((s) => s.pantry);
  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const customIngredients = useKitchenStore((s) => s.customIngredients);
  const upsertPantryItem = useKitchenStore((s) => s.upsertPantryItem);
  const setPantryItemExpiry = useKitchenStore((s) => s.setPantryItemExpiry);
  const removePantryItem = useKitchenStore((s) => s.removePantryItem);
  const setLocalPrice = useKitchenStore((s) => s.setLocalPrice);
  const addCustomIngredient = useKitchenStore((s) => s.addCustomIngredient);
  const loadDemoData = useKitchenStore((s) => s.loadDemoData);
  const user = useAuthStore((s) => s.user);
  const colors = useThemeColors();

  const [addModalVisible, setAddModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customUnit, setCustomUnit] = useState<string>("inite");
  const [customPrice, setCustomPrice] = useState("75");
  const [customPhotoUri, setCustomPhotoUri] = useState<string | null>(null);
  const [creatingCustom, setCreatingCustom] = useState(false);

  const [editingPriceItem, setEditingPriceItem] = useState<PantryItem | null>(
    null,
  );
  const [editingExpiryItem, setEditingExpiryItem] =
    useState<PantryItem | null>(null);
  const [editingUnitItem, setEditingUnitItem] = useState<PantryItem | null>(
    null,
  );
  const [priceInput, setPriceInput] = useState("");
  const [photoModalIngredient, setPhotoModalIngredient] =
    useState<Ingredient | null>(null);
  const [loadingDemo, setLoadingDemo] = useState(false);

  const allIngredients = useMemo(
    () => getAllIngredients(customIngredients),
    [customIngredients],
  );

  const pantryById = useMemo(
    () => Object.fromEntries(pantry.map((item) => [item.ingredientId, item])),
    [pantry],
  );

  const filteredIngredients = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    if (!q) return allIngredients;
    return allIngredients.filter((ing) => {
      const candidates = [ing.name.ht, ing.name.fr, ...ing.synonyms];
      return candidates.some((text) => normalizeSearch(text).includes(q));
    });
  }, [searchQuery, allIngredients]);

  const noExactMatchForQuery =
    searchQuery.trim().length > 0 && filteredIngredients.length === 0;
  const shouldRenderCustomForm = showCustomForm || noExactMatchForQuery;

  useEffect(() => {
    if (noExactMatchForQuery && !showCustomForm) {
      setCustomName(searchQuery.trim());
    }
  }, [noExactMatchForQuery, searchQuery, showCustomForm]);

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
    const currentPrice = getResolvedIngredientPriceHTG(
      item.ingredientId,
      localPriceMap,
      customIngredients,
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
    setShowCustomForm(false);
    setCustomName("");
    setCustomUnit("inite");
    setCustomPrice("75");
    setCustomPhotoUri(null);
    setAddModalVisible(true);
  };

  const handlePickCustomPhoto = async (source: "camera" | "gallery") => {
    try {
      const perm =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;

      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.7,
      };
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);

      if (!result.canceled && result.assets && result.assets[0]?.uri) {
        setCustomPhotoUri(result.assets[0].uri);
      }
    } catch {
      // Permission or picker canceled gracefully
    }
  };

  const handleCreateCustomIngredient = async () => {
    const nameToUse = (customName || searchQuery).trim();
    if (!nameToUse || creatingCustom) return;

    const parsedPrice = Number(customPrice.replace(",", ".").trim());
    const resolvedPrice =
      Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : 50;

    setCreatingCustom(true);
    try {
      await addCustomIngredient({
        name: nameToUse,
        defaultUnit: customUnit,
        defaultPriceHTG: resolvedPrice,
        imageUri: customPhotoUri,
        addToPantry: true,
        initialQuantity: 1,
      });
      setCustomName("");
      setCustomPrice("75");
      setCustomPhotoUri(null);
      setShowCustomForm(false);
      setSearchQuery("");
      setAddModalVisible(false);
    } finally {
      setCreatingCustom(false);
    }
  };

  const itemCountLabel =
    pantry.length === 1
      ? translate(locale, "pantry", "itemCountOne")
      : translate(locale, "pantry", "itemCount", { count: pantry.length });

  const handleSelectFreshness = async (days: number | null) => {
    if (!editingExpiryItem) return;
    const nextExpiry =
      days === null
        ? null
        : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    await setPantryItemExpiry(editingExpiryItem.ingredientId, nextExpiry);
    setEditingExpiryItem(null);
  };

  const handleSwitchMarmiteUnit = async (nextUnit: MarmiteUnit) => {
    if (!editingUnitItem) return;
    const convertedQty = Math.max(
      0.1,
      convertMarmiteQuantity(
        editingUnitItem.quantity,
        editingUnitItem.unit,
        nextUnit,
        doumInTiMamit,
      ),
    );
    await upsertPantryItem(
      editingUnitItem.ingredientId,
      convertedQty,
      nextUnit,
    );
    setEditingUnitItem(null);
  };

  const editingIngredient = editingPriceItem
    ? getIngredientById(editingPriceItem.ingredientId, customIngredients)
    : undefined;

  const editingExpiryIngredient = editingExpiryItem
    ? getIngredientById(editingExpiryItem.ingredientId, customIngredients)
    : undefined;

  const editingUnitIngredient = editingUnitItem
    ? getIngredientById(editingUnitItem.ingredientId, customIngredients)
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
                const ingredient = getIngredientById(
                  item.ingredientId,
                  customIngredients,
                );
                const priceHTG = getResolvedIngredientPriceHTG(
                  item.ingredientId,
                  localPriceMap,
                  customIngredients,
                );
                const expiringSoon = isExpiringSoon(item.expiresAt, 3);
                const daysLeft = getDaysUntilExpiry(item.expiresAt);

                return (
                  <AppCard key={item.ingredientId} className="gap-3">
                    {/* Top Row: Thumbnail + Ingredient Name + Freshness + Price Badge */}
                    <View className="flex-row items-center justify-between gap-2">
                      <View className="flex-row items-center gap-2.5 flex-1">
                        <IngredientThumbnail
                          ingredient={ingredient}
                          ingredientId={item.ingredientId}
                          onPress={
                            APP_CONFIG.features.allowCustomIngredientPhotos &&
                            ingredient
                              ? () => setPhotoModalIngredient(ingredient)
                              : undefined
                          }
                        />
                        <View className="flex-1 gap-1">
                          <Text className="text-base font-bold text-ink">
                            {ingredient
                              ? ingredient.name[locale]
                              : item.ingredientId}
                          </Text>
                          {expiringSoon ? (
                            <AnimatedPressable
                              onPress={() => setEditingExpiryItem(item)}
                              className="self-start"
                            >
                              <Badge
                                label={translate(locale, "pantry", "useSoon")}
                                icon="time-outline"
                                variant="warning"
                              />
                            </AnimatedPressable>
                          ) : daysLeft !== null ? (
                            <AnimatedPressable
                              onPress={() => setEditingExpiryItem(item)}
                              className="self-start"
                            >
                              <Badge
                                label={translate(
                                  locale,
                                  "pantry",
                                  "freshnessDays",
                                  { days: Math.max(1, daysLeft) },
                                )}
                                icon="time-outline"
                                variant="neutral"
                              />
                            </AnimatedPressable>
                          ) : null}
                        </View>
                      </View>

                      <View className="flex-row items-center gap-1.5">
                        <AnimatedPressable
                          onPress={() => setEditingExpiryItem(item)}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={translate(
                            locale,
                            "pantry",
                            "freshnessTitle",
                          )}
                          className={`w-8 h-8 rounded-full border items-center justify-center ${
                            expiringSoon
                              ? "bg-accent-soft border-accent/30"
                              : "bg-surface border-border"
                          }`}
                        >
                          <Ionicons
                            name="time-outline"
                            size={15}
                            color={expiringSoon ? colors.accent : colors.muted}
                          />
                        </AnimatedPressable>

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
                    </View>

                    {/* Bottom Row: Unit (switchable if marmite) + Direct Quantity Input with Stepper */}
                    <View className="flex-row items-center justify-between">
                      {isMarmiteUnit(item.unit) ? (
                        <AnimatedPressable
                          onPress={() => setEditingUnitItem(item)}
                          className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface border border-border"
                        >
                          <Text className="text-sm font-semibold text-muted">
                            {formatDisplayQuantity(
                              item.quantity,
                              item.unit,
                              item.ingredientId,
                              "pantry",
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
                          </Text>
                          <Ionicons
                            name="swap-vertical-outline"
                            size={13}
                            color={colors.primary}
                          />
                        </AnimatedPressable>
                      ) : (
                        <Text className="text-sm font-semibold text-muted">
                          {formatDisplayQuantity(
                            item.quantity,
                            item.unit,
                            item.ingredientId,
                            "pantry",
                            locale,
                          )}{" "}
                          {formatUnit(item.unit, locale)}
                        </Text>
                      )}

                      <View className="flex-row items-center gap-2">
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

                        <PantryQuantityInput
                          quantity={item.quantity}
                          onCommit={(nextQty) =>
                            upsertPantryItem(
                              item.ingredientId,
                              nextQty,
                              item.unit,
                            )
                          }
                          onRemove={() => removePantryItem(item.ingredientId)}
                        />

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

      {/* Modal: Search, Add, or Create Custom Ingredient */}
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

        {/* Toggle Custom Unlisted Ingredient Form */}
        {!noExactMatchForQuery && (
          <AnimatedPressable
            onPress={() => {
              setShowCustomForm((prev) => {
                const next = !prev;
                if (next && searchQuery.trim() && !customName) {
                  setCustomName(searchQuery.trim());
                }
                return next;
              });
            }}
            className="flex-row items-center justify-between px-3.5 py-2.5 rounded-xl bg-primary-soft border border-primary/25"
          >
            <View className="flex-row items-center gap-2">
              <Ionicons
                name={
                  showCustomForm ? "chevron-up-outline" : "add-circle-outline"
                }
                size={16}
                color={colors.primary}
              />
              <Text className="text-xs font-bold text-primary">
                {translate(locale, "pantry", "newCustomBtn")}
              </Text>
            </View>
          </AnimatedPressable>
        )}

        {shouldRenderCustomForm ? (
          <ScrollView
            contentContainerClassName="gap-3 pb-4"
            keyboardShouldPersistTaps="handled"
          >
            <View className="p-3.5 rounded-2xl bg-surface border border-border gap-3">
              <Text className="text-sm font-extrabold text-ink">
                {translate(locale, "pantry", "customFormTitle")}
              </Text>

              {/* Name */}
              <View className="gap-1">
                <Text className="text-xs font-bold text-muted">
                  {translate(locale, "pantry", "customNameLabel")} *
                </Text>
                <TextInput
                  value={customName}
                  onChangeText={setCustomName}
                  placeholder={translate(
                    locale,
                    "pantry",
                    "customNamePlaceholder",
                  )}
                  placeholderTextColor={colors.muted}
                  className="bg-card text-ink px-3 py-2.5 rounded-xl border border-border text-sm font-medium"
                />
              </View>

              {/* Unit Pills */}
              <View className="gap-1.5">
                <Text className="text-xs font-bold text-muted">
                  {translate(locale, "pantry", "customUnitLabel")}
                </Text>
                <View className="flex-row flex-wrap gap-1.5">
                  {CUSTOM_UNIT_OPTIONS.map((u) => {
                    const active = customUnit === u;
                    return (
                      <AnimatedPressable
                        key={u}
                        onPress={() => setCustomUnit(u)}
                        className={`px-3 py-1.5 rounded-full border ${
                          active
                            ? "bg-primary border-primary"
                            : "bg-card border-border"
                        }`}
                      >
                        <Text
                          className={`text-xs font-bold ${
                            active ? "text-on-primary" : "text-ink"
                          } ${isItalicUnit(u, locale) ? "italic" : ""}`}
                        >
                          {formatUnit(u, locale)}
                        </Text>
                      </AnimatedPressable>
                    );
                  })}
                </View>
              </View>

              {/* Price HTG */}
              <View className="gap-1">
                <Text className="text-xs font-bold text-muted">
                  {translate(locale, "pantry", "customPriceLabel", {
                    currency: APP_CONFIG.currency.code,
                  })}
                </Text>
                <View className="flex-row items-center bg-card px-3 rounded-xl border border-border">
                  <TextInput
                    value={customPrice}
                    onChangeText={setCustomPrice}
                    keyboardType="numeric"
                    placeholder={translate(
                      locale,
                      "pantry",
                      "pricePlaceholder",
                    )}
                    placeholderTextColor={colors.muted}
                    className="flex-1 py-2.5 text-sm font-bold text-ink"
                  />
                  <Text className="text-xs font-bold text-muted">
                    {APP_CONFIG.currency.code}
                  </Text>
                </View>
              </View>

              {/* Optional Photo */}
              {APP_CONFIG.features.allowCustomIngredientPhotos && (
                <View className="gap-2">
                  <Text className="text-xs font-bold text-muted">
                    {translate(locale, "pantry", "customPhotoOptional")}
                  </Text>
                  <View className="flex-row items-center gap-2.5">
                    {customPhotoUri && (
                      <Image
                        source={{ uri: customPhotoUri }}
                        resizeMode="cover"
                        className="w-10 h-10 rounded-xl border border-border"
                      />
                    )}
                    <AppButton
                      label={translate(locale, "common", "recipe.takePhoto")}
                      onPress={() => handlePickCustomPhoto("camera")}
                      icon="camera-outline"
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                    />
                    <AppButton
                      label={translate(
                        locale,
                        "common",
                        "recipe.chooseGallery",
                      )}
                      onPress={() => handlePickCustomPhoto("gallery")}
                      icon="images-outline"
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                    />
                  </View>
                </View>
              )}

              <AppButton
                label={translate(locale, "pantry", "createAndAdd")}
                onPress={handleCreateCustomIngredient}
                loading={creatingCustom}
                disabled={!(customName || searchQuery).trim()}
                icon="add-circle-outline"
                variant="primary"
                size="md"
                fullWidth
              />
            </View>
          </ScrollView>
        ) : (
          <FlatList
            data={filteredIngredients}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            ItemSeparatorComponent={() => <View className="h-2" />}
            contentContainerStyle={{ paddingBottom: 16 }}
            renderItem={({ item: ing }) => {
              const existing = pantryById[ing.id];
              const priceHTG = getResolvedIngredientPriceHTG(
                ing.id,
                localPriceMap,
                customIngredients,
              );

              return (
                <AnimatedPressable
                  onPress={() => handleAddIngredient(ing)}
                  className="flex-row items-center justify-between p-3.5 rounded-xl bg-surface border border-border gap-2.5"
                >
                  <IngredientThumbnail ingredient={ing} />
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
                      <Ionicons
                        name="add"
                        size={18}
                        color={colors.onPrimary}
                      />
                    </View>
                  </View>
                </AnimatedPressable>
              );
            }}
          />
        )}
      </BottomSheetModal>

      {/* Modal: Quick Freshness / Expiry Tag */}
      <BottomSheetModal
        visible={editingExpiryItem !== null}
        onClose={() => setEditingExpiryItem(null)}
        title={translate(locale, "pantry", "freshnessTitle")}
        subtitle={
          editingExpiryItem
            ? translate(locale, "pantry", "freshnessSubtitle", {
                name: editingExpiryIngredient
                  ? editingExpiryIngredient.name[locale]
                  : editingExpiryItem.ingredientId,
              })
            : undefined
        }
      >
        <View className="flex-row flex-wrap gap-2.5 pb-2">
          {FRESHNESS_OPTIONS.map((opt) => {
            const currentDays = getDaysUntilExpiry(editingExpiryItem?.expiresAt);
            const active =
              opt.days === null
                ? !editingExpiryItem?.expiresAt
                : currentDays !== null &&
                  ((opt.days === 3 && currentDays <= 3) ||
                    (opt.days === 7 && currentDays > 3 && currentDays <= 7) ||
                    (opt.days === 14 && currentDays > 7));
            return (
              <AnimatedPressable
                key={opt.i18nKey}
                onPress={() => handleSelectFreshness(opt.days)}
                className={`flex-1 min-w-[44%] py-3 px-3 rounded-xl border items-center justify-center ${
                  active
                    ? opt.days === 3
                      ? "bg-accent border-accent"
                      : "bg-primary border-primary"
                    : "bg-surface border-border"
                }`}
              >
                <Text
                  className={`text-sm font-bold ${
                    active ? "text-on-primary" : "text-ink"
                  }`}
                >
                  {translate(locale, "pantry", opt.i18nKey)}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </BottomSheetModal>

      {/* Modal: Switch Marmite Unit (ti_mamit / doum / gwo_mamit) */}
      <BottomSheetModal
        visible={editingUnitItem !== null}
        onClose={() => setEditingUnitItem(null)}
        title={translate(locale, "pantry", "unitSwitchTitle")}
        subtitle={
          editingUnitItem
            ? translate(locale, "pantry", "unitSwitchSubtitle", {
                name: editingUnitIngredient
                  ? editingUnitIngredient.name[locale]
                  : editingUnitItem.ingredientId,
              })
            : undefined
        }
      >
        <View className="gap-2.5 pb-2">
          {MARMITE_UNIT_OPTIONS.map((unitKey) => {
            const active =
              editingUnitItem !== null &&
              normalizeUnitKey(editingUnitItem.unit) === unitKey;
            const previewQty = editingUnitItem
              ? convertMarmiteQuantity(
                  editingUnitItem.quantity,
                  editingUnitItem.unit,
                  unitKey,
                  doumInTiMamit,
                )
              : 0;
            return (
              <AnimatedPressable
                key={unitKey}
                onPress={() => handleSwitchMarmiteUnit(unitKey)}
                className={`flex-row items-center justify-between p-3.5 rounded-xl border ${
                  active
                    ? "bg-primary-soft border-primary/50"
                    : "bg-surface border-border"
                }`}
              >
                <Text
                  className={`text-sm font-bold ${
                    active ? "text-primary" : "text-ink"
                  } ${isItalicUnit(unitKey, locale) ? "italic" : ""}`}
                >
                  {formatUnit(unitKey, locale)}
                </Text>
                <Text className="text-xs font-extrabold text-muted">
                  {formatDisplayQuantity(
                    previewQty,
                    unitKey,
                    editingUnitItem?.ingredientId,
                    "pantry",
                    locale,
                  )}{" "}
                  <Text
                    className={
                      isItalicUnit(unitKey, locale) ? "italic" : undefined
                    }
                  >
                    {formatUnit(unitKey, locale)}
                  </Text>
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </BottomSheetModal>

      {/* Modal: Edit Ingredient Photo */}
      <IngredientPhotoModal
        ingredient={photoModalIngredient}
        onClose={() => setPhotoModalIngredient(null)}
      />
    </View>
  );
}
