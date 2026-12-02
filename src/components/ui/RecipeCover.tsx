import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { Recipe } from "../../core/interfaces/types";
import { resolveRecipeCover } from "../../providers/media/mediaResolver";
import { useAppStore } from "../../store/useAppStore";

export type RecipeCoverSize = "sm" | "md" | "hero";

export interface RecipeCoverProps {
  recipe: Recipe;
  size?: RecipeCoverSize;
  className?: string;
}

const SIZE_SPECS: Record<
  RecipeCoverSize,
  { container: string; iconSize: number }
> = {
  sm: { container: "w-12 h-12 rounded-xl", iconSize: 20 },
  md: { container: "w-14 h-14 rounded-xl", iconSize: 24 },
  hero: { container: "w-full h-36 rounded-2xl", iconSize: 40 },
};

export function RecipeCover({
  recipe,
  size = "md",
  className,
}: RecipeCoverProps) {
  const theme = useAppStore((s) => s.theme);
  const cover = resolveRecipeCover(recipe);
  const spec = SIZE_SPECS[size];
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [recipe.id, cover.imageSource]);

  const bgTint = cover.tint[theme];
  const iconColor = cover.iconColor[theme];

  return (
    <View
      className={`overflow-hidden items-center justify-center border border-border/60 shrink-0 ${spec.container} ${className ?? ""}`}
      style={{ backgroundColor: bgTint }}
    >
      {cover.imageSource && !imageFailed ? (
        <Image
          source={cover.imageSource}
          onError={() => setImageFailed(true)}
          resizeMode="cover"
          className="w-full h-full"
        />
      ) : size === "hero" ? (
        <View
          className="w-16 h-16 rounded-full items-center justify-center"
          style={{
            backgroundColor:
              theme === "dark"
                ? "rgba(255, 255, 255, 0.06)"
                : "rgba(255, 255, 255, 0.65)",
          }}
        >
          <Ionicons name={cover.icon} size={spec.iconSize} color={iconColor} />
        </View>
      ) : (
        <Ionicons name={cover.icon} size={spec.iconSize} color={iconColor} />
      )}
    </View>
  );
}
