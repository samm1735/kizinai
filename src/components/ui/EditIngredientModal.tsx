import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import {
  Alert,
  Image,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { APP_CONFIG } from "../../config/app.config";
import { isItalicUnit, normalizeUnitKey } from "../../core/engine/units";
import { Ingredient } from "../../core/interfaces/types";
import { INGREDIENT_BY_ID } from "../../data";
import { formatUnit, translate } from "../../i18n";
import { resolveIngredientVisual } from "../../providers/media/mediaResolver";
import { useAppStore } from "../../store/useAppStore";
import {
  getResolvedIngredientPriceHTG,
  useKitchenStore,
} from "../../store/useKitchenStore";
import { useThemeColors } from "../../theme/useThemeColors";
import { AnimatedPressable } from "../AnimatedPressable";
import { AppButton } from "./AppButton";
import { BottomSheetModal } from "./BottomSheetModal";

const EDIT_UNIT_OPTIONS = [
  "ti_mamit",
  "doum",
  "gwo_mamit",
  "inite",
  "pòsyon",
  "kuyè",
  "vè",
  "liv",
  "pakè",
] as const;

export interface EditIngredientModalProps {
  ingredient: Ingredient | null;
  onClose: () => void;
  onSaved?: (ingredientId: string) => void;
  onDeleted?: (ingredientId: string) => void;
}

export function EditIngredientModal({
  ingredient,
  onClose,
  onSaved,
  onDeleted,
}: EditIngredientModalProps) {
  const locale = useAppStore((s) => s.locale);
  const theme = useAppStore((s) => s.theme);
  const selectedDepartment = useAppStore((s) => s.selectedDepartment);
  const colors = useThemeColors();

  const localPriceMap = useKitchenStore((s) => s.localPriceMap);
  const customIngredients = useKitchenStore((s) => s.customIngredients);
  const ingredientMediaMap = useKitchenStore((s) => s.ingredientMediaMap);
  const ingredientOverrides = useKitchenStore((s) => s.ingredientOverrides);
  const setLocalPrice = useKitchenStore((s) => s.setLocalPrice);
  const setIngredientMedia = useKitchenStore((s) => s.setIngredientMedia);
  const upsertIngredientOverride = useKitchenStore(
    (s) => s.upsertIngredientOverride,
  );
  const deleteIngredientOverride = useKitchenStore(
    (s) => s.deleteIngredientOverride,
  );
  const updateCustomIngredient = useKitchenStore(
    (s) => s.updateCustomIngredient,
  );
  const deleteCustomIngredient = useKitchenStore(
    (s) => s.deleteCustomIngredient,
  );

  const [nameInput, setNameInput] = useState("");
  const [selectedUnit, setSelectedUnit] = useState<string>("inite");
  const [priceInput, setPriceInput] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [saving, setSaving] = useState(false);

  const isBuiltin = ingredient ? ingredient.id in INGREDIENT_BY_ID : false;
  const builtinBase = ingredient ? INGREDIENT_BY_ID[ingredient.id] : undefined;
  const hasBuiltinOverride = Boolean(
    ingredient &&
      isBuiltin &&
      (ingredientOverrides[ingredient.id] || ingredientMediaMap[ingredient.id]),
  );

  useEffect(() => {
    if (!ingredient) return;
    const resolvedPrice = getResolvedIngredientPriceHTG(
      ingredient.id,
      localPriceMap,
      customIngredients,
      selectedDepartment,
    );
    setNameInput(ingredient.name[locale]);
    setSelectedUnit(normalizeUnitKey(ingredient.defaultUnit) || "inite");
    setPriceInput(String(Math.round(resolvedPrice)));
    setPhotoUri(ingredientMediaMap[ingredient.id] ?? null);
    setPermissionDenied(false);
  }, [
    ingredient,
    locale,
    localPriceMap,
    customIngredients,
    ingredientMediaMap,
    selectedDepartment,
  ]);

  const handlePickPhoto = async (source: "camera" | "gallery") => {
    setPermissionDenied(false);
    try {
      const perm =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        setPermissionDenied(true);
        return;
      }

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
        setPhotoUri(result.assets[0].uri);
      }
    } catch {
      setPermissionDenied(true);
    }
  };

  const handleSave = async () => {
    if (!ingredient || saving) return;
    const trimmedName = nameInput.trim();
    if (!trimmedName) return;

    const parsedPrice = Number(priceInput.replace(",", ".").trim());
    const validPrice =
      Number.isFinite(parsedPrice) && parsedPrice >= 0
        ? Math.round(parsedPrice)
        : undefined;

    setSaving(true);
    try {
      const existingPhoto = ingredientMediaMap[ingredient.id] ?? null;

      if (isBuiltin && builtinBase) {
        const matchesDefaultName =
          trimmedName === builtinBase.name.ht ||
          trimmedName === builtinBase.name.fr;
        const matchesDefaultUnit =
          normalizeUnitKey(selectedUnit) ===
          normalizeUnitKey(builtinBase.defaultUnit);

        await upsertIngredientOverride(ingredient.id, {
          customName: matchesDefaultName ? null : trimmedName,
          defaultUnit: matchesDefaultUnit ? null : selectedUnit,
        });

        const currentResolvedPrice = Math.round(
          getResolvedIngredientPriceHTG(
            ingredient.id,
            localPriceMap,
            customIngredients,
            selectedDepartment,
          ),
        );
        if (validPrice !== undefined && validPrice !== currentResolvedPrice) {
          await setLocalPrice(ingredient.id, validPrice);
        }

        if (photoUri !== existingPhoto) {
          await setIngredientMedia(ingredient.id, photoUri);
        }
      } else {
        await updateCustomIngredient(ingredient.id, {
          name: trimmedName,
          defaultUnit: selectedUnit,
          defaultPriceHTG: validPrice,
          imageUri: photoUri,
        });

        const currentResolvedPrice = Math.round(
          getResolvedIngredientPriceHTG(
            ingredient.id,
            localPriceMap,
            customIngredients,
            selectedDepartment,
          ),
        );
        if (validPrice !== undefined && validPrice !== currentResolvedPrice) {
          await setLocalPrice(ingredient.id, validPrice);
        }
      }

      onSaved?.(ingredient.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleResetBuiltinToDefault = async () => {
    if (!ingredient || !isBuiltin || saving) return;
    setSaving(true);
    try {
      await deleteIngredientOverride(ingredient.id);
      if (ingredientMediaMap[ingredient.id]) {
        await setIngredientMedia(ingredient.id, null);
      }
      onSaved?.(ingredient.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteCustom = () => {
    if (!ingredient || isBuiltin || saving) return;
    Alert.alert(
      translate(locale, "pantry", "deleteCustomConfirmTitle"),
      translate(locale, "pantry", "deleteCustomConfirmBody", {
        name: ingredient.name[locale],
      }),
      [
        {
          text: translate(locale, "common", "actions.cancel"),
          style: "cancel",
        },
        {
          text: translate(locale, "common", "actions.delete"),
          style: "destructive",
          onPress: async () => {
            setSaving(true);
            try {
              await deleteCustomIngredient(ingredient.id);
              onDeleted?.(ingredient.id);
              onClose();
            } finally {
              setSaving(false);
            }
          },
        },
      ],
    );
  };

  const visual = ingredient ? resolveIngredientVisual(ingredient) : null;

  return (
    <BottomSheetModal
      visible={ingredient !== null}
      onClose={onClose}
      title={translate(locale, "pantry", "editIngredientTitle")}
      subtitle={ingredient ? ingredient.name[locale] : undefined}
      maxHeightClassName="max-h-[88%]"
    >
      <ScrollView
        contentContainerClassName="gap-4 pb-4"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Photo Section */}
        {APP_CONFIG.features.allowCustomIngredientPhotos && ingredient && visual && (
          <View className="items-center gap-3 p-3.5 rounded-2xl bg-surface border border-border">
            <View
              className="w-16 h-16 rounded-2xl overflow-hidden items-center justify-center border border-border/60"
              style={{ backgroundColor: visual.tint[theme] }}
            >
              {photoUri ? (
                <Image
                  source={{ uri: photoUri }}
                  resizeMode="cover"
                  className="w-full h-full"
                />
              ) : (
                <Text className="text-3xl">{visual.emoji}</Text>
              )}
            </View>

            <View className="flex-row items-center gap-2 w-full">
              <AppButton
                label={translate(locale, "common", "recipe.takePhoto")}
                onPress={() => handlePickPhoto("camera")}
                icon="camera-outline"
                variant="secondary"
                size="sm"
                className="flex-1"
              />
              <AppButton
                label={translate(locale, "common", "recipe.chooseGallery")}
                onPress={() => handlePickPhoto("gallery")}
                icon="images-outline"
                variant="secondary"
                size="sm"
                className="flex-1"
              />
            </View>

            {photoUri && (
              <AnimatedPressable
                onPress={() => setPhotoUri(null)}
                className="flex-row items-center gap-1 py-1"
              >
                <Ionicons
                  name="refresh-outline"
                  size={13}
                  color={colors.muted}
                />
                <Text className="text-xs font-bold text-muted">
                  {translate(locale, "pantry", "resetPhoto")}
                </Text>
              </AnimatedPressable>
            )}

            {permissionDenied && (
              <Text className="text-xs text-warning text-center">
                {translate(locale, "common", "recipe.permissionDenied")}
              </Text>
            )}
          </View>
        )}

        {/* Name Input */}
        <View className="gap-1.5">
          <Text className="text-xs font-bold text-muted">
            {translate(locale, "pantry", "customNameLabel")}
          </Text>
          <TextInput
            value={nameInput}
            onChangeText={setNameInput}
            placeholder={translate(locale, "pantry", "customNamePlaceholder")}
            placeholderTextColor={colors.muted}
            className="bg-surface text-ink px-3.5 py-3 rounded-xl border border-border text-sm font-bold"
          />
        </View>

        {/* Default Unit Pills */}
        <View className="gap-1.5">
          <Text className="text-xs font-bold text-muted">
            {translate(locale, "pantry", "customUnitLabel")}
          </Text>
          <View className="flex-row flex-wrap gap-1.5">
            {EDIT_UNIT_OPTIONS.map((unitKey) => {
              const active = normalizeUnitKey(selectedUnit) === unitKey;
              return (
                <AnimatedPressable
                  key={unitKey}
                  onPress={() => setSelectedUnit(unitKey)}
                  className={`px-3 py-1.5 rounded-full border ${
                    active
                      ? "bg-primary border-primary"
                      : "bg-surface border-border"
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      active ? "text-on-primary" : "text-ink"
                    } ${isItalicUnit(unitKey, locale) ? "italic" : ""}`}
                  >
                    {formatUnit(unitKey, locale)}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </View>
        </View>

        {/* HTG Price Input */}
        <View className="gap-1.5">
          <Text className="text-xs font-bold text-muted">
            {translate(locale, "pantry", "customPriceLabel", {
              currency: APP_CONFIG.currency.code,
            })}{" "}
            ({translate(locale, "pantry", "pricePerUnit", {
              unit: formatUnit(selectedUnit, locale),
            })})
          </Text>
          <View className="flex-row items-center bg-surface rounded-xl border border-border px-3.5">
            <TextInput
              value={priceInput}
              onChangeText={setPriceInput}
              keyboardType="numeric"
              placeholder={translate(locale, "pantry", "pricePlaceholder")}
              placeholderTextColor={colors.muted}
              onSubmitEditing={handleSave}
              className="flex-1 py-3 text-base font-bold text-ink"
            />
            <Text className="text-sm font-bold text-muted">
              {APP_CONFIG.currency.code}
            </Text>
          </View>
        </View>

        {/* Save & Cancel Buttons */}
        <View className="flex-row items-center gap-2.5 pt-1">
          <AppButton
            label={translate(locale, "common", "actions.cancel")}
            onPress={onClose}
            variant="secondary"
            size="md"
            className="flex-1"
          />
          <AppButton
            label={translate(locale, "common", "actions.save")}
            onPress={handleSave}
            loading={saving}
            disabled={!nameInput.trim() || saving}
            variant="primary"
            size="md"
            className="flex-1"
          />
        </View>

        {/* Secondary Bottom Action: Reset to Default (Built-in) or Delete (Custom) */}
        {isBuiltin && hasBuiltinOverride && (
          <AppButton
            label={translate(locale, "pantry", "resetIngredientDefault")}
            onPress={handleResetBuiltinToDefault}
            disabled={saving}
            icon="refresh-outline"
            variant="ghost"
            size="sm"
            fullWidth
          />
        )}

        {!isBuiltin && ingredient && (
          <AnimatedPressable
            onPress={handleConfirmDeleteCustom}
            disabled={saving}
            accessibilityRole="button"
            className="flex-row items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-surface border border-danger/35"
          >
            <Ionicons name="trash-outline" size={15} color={colors.danger} />
            <Text className="text-xs font-bold text-danger">
              {translate(locale, "pantry", "deleteCustomBtn")}
            </Text>
          </AnimatedPressable>
        )}
      </ScrollView>
    </BottomSheetModal>
  );
}
