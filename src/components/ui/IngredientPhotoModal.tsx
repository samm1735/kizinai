import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Text, View } from "react-native";
import { Ingredient } from "../../core/interfaces/types";
import { translate } from "../../i18n";
import { useAppStore } from "../../store/useAppStore";
import { useKitchenStore } from "../../store/useKitchenStore";
import { AppButton } from "./AppButton";
import { BottomSheetModal } from "./BottomSheetModal";
import { IngredientThumbnail } from "./IngredientThumbnail";

export interface IngredientPhotoModalProps {
  ingredient: Ingredient | null;
  onClose: () => void;
}

export function IngredientPhotoModal({
  ingredient,
  onClose,
}: IngredientPhotoModalProps) {
  const locale = useAppStore((s) => s.locale);
  const ingredientMediaMap = useKitchenStore((s) => s.ingredientMediaMap);
  const setIngredientMedia = useKitchenStore((s) => s.setIngredientMedia);

  const [permissionDenied, setPermissionDenied] = useState(false);

  const hasCustomPhoto = ingredient
    ? Boolean(ingredientMediaMap[ingredient.id])
    : false;

  const handlePick = async (source: "camera" | "gallery") => {
    if (!ingredient) return;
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
        await setIngredientMedia(ingredient.id, result.assets[0].uri);
        onClose();
      }
    } catch {
      setPermissionDenied(true);
    }
  };

  const handleReset = async () => {
    if (!ingredient) return;
    await setIngredientMedia(ingredient.id, null);
    onClose();
  };

  return (
    <BottomSheetModal
      visible={ingredient !== null}
      onClose={() => {
        setPermissionDenied(false);
        onClose();
      }}
      title={translate(locale, "pantry", "photoModalTitle")}
      subtitle={
        ingredient
          ? translate(locale, "pantry", "photoModalSubtitle", {
              name: ingredient.name[locale],
            })
          : undefined
      }
    >
      <View className="items-center gap-4 pt-2 pb-2">
        {ingredient && <IngredientThumbnail ingredient={ingredient} size="lg" />}

        <View className="flex-row items-center gap-2.5 w-full">
          <AppButton
            label={translate(locale, "common", "recipe.takePhoto")}
            onPress={() => handlePick("camera")}
            icon="camera-outline"
            variant="primary"
            size="md"
            className="flex-1"
          />
          <AppButton
            label={translate(locale, "common", "recipe.chooseGallery")}
            onPress={() => handlePick("gallery")}
            icon="images-outline"
            variant="secondary"
            size="md"
            className="flex-1"
          />
        </View>

        {hasCustomPhoto && (
          <AppButton
            label={translate(locale, "pantry", "resetPhoto")}
            onPress={handleReset}
            icon="refresh-outline"
            variant="ghost"
            size="sm"
            fullWidth
          />
        )}

        {permissionDenied && (
          <Text className="text-xs text-warning text-center">
            {translate(locale, "common", "recipe.permissionDenied")}
          </Text>
        )}
      </View>
    </BottomSheetModal>
  );
}
