import { useEffect, useState } from "react";
import { Image, ImageSourcePropType, Text, View } from "react-native";
import { Ingredient } from "../../core/interfaces/types";
import { resolveIngredientVisual } from "../../providers/media/mediaResolver";
import { useAppStore } from "../../store/useAppStore";
import {
  getIngredientById,
  useKitchenStore,
} from "../../store/useKitchenStore";
import { AnimatedPressable } from "../AnimatedPressable";

export interface IngredientThumbnailProps {
  ingredient?: Ingredient;
  ingredientId?: string;
  size?: "sm" | "md" | "lg";
  onPress?: () => void;
  className?: string;
}

const FALLBACK_INGREDIENT: Ingredient = {
  id: "other",
  name: { ht: "", fr: "" },
  synonyms: [],
  category: "other",
  defaultUnit: "inite",
  defaultPriceHTG: 0,
  allergens: [],
};

export function IngredientThumbnail({
  ingredient,
  ingredientId,
  size = "md",
  onPress,
  className,
}: IngredientThumbnailProps) {
  const theme = useAppStore((s) => s.theme);
  const customIngredients = useKitchenStore((s) => s.customIngredients);
  const ingredientOverrides = useKitchenStore((s) => s.ingredientOverrides);
  const ingredientMediaMap = useKitchenStore((s) => s.ingredientMediaMap);

  const resolvedId = ingredient?.id ?? ingredientId;
  const resolvedIngredient =
    ingredient ??
    (resolvedId
      ? getIngredientById(resolvedId, customIngredients, ingredientOverrides)
      : undefined) ??
    FALLBACK_INGREDIENT;

  const customPhotoUri = resolvedId
    ? ingredientMediaMap[resolvedId]
    : undefined;
  const visual = resolveIngredientVisual(resolvedIngredient);
  const effectiveSource: ImageSourcePropType | undefined = customPhotoUri
    ? { uri: customPhotoUri }
    : visual.imageSource;

  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [resolvedIngredient.id, customPhotoUri, visual.imageUrl]);

  const sizeClass =
    size === "sm"
      ? "w-8 h-8 rounded-lg"
      : size === "lg"
        ? "w-16 h-16 rounded-2xl"
        : "w-10 h-10 rounded-xl";
  const emojiSizeClass =
    size === "sm" ? "text-base" : size === "lg" ? "text-3xl" : "text-lg";

  const content = (
    <View
      className={`overflow-hidden items-center justify-center border border-border/60 shrink-0 ${sizeClass} ${className ?? ""}`}
      style={{ backgroundColor: visual.tint[theme] }}
    >
      {effectiveSource && !imageFailed ? (
        <Image
          source={effectiveSource}
          onError={() => setImageFailed(true)}
          resizeMode="cover"
          className="w-full h-full"
        />
      ) : (
        <Text className={emojiSizeClass}>{visual.emoji}</Text>
      )}
    </View>
  );

  if (onPress) {
    return (
      <AnimatedPressable onPress={onPress} hitSlop={4}>
        {content}
      </AnimatedPressable>
    );
  }

  return content;
}
