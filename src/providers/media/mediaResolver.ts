import { Ionicons } from "@expo/vector-icons";
import { ImageSourcePropType } from "react-native";
import { APP_CONFIG } from "../../config/app.config";
import { Recipe } from "../../core/interfaces/types";

export type RecipeCulinaryCategory =
  | "rice_beans"
  | "breakfast"
  | "soup_stew"
  | "protein_main"
  | "pasta_quick"
  | "salad_fresh";

export interface ResolvedRecipeCover {
  category: RecipeCulinaryCategory;
  icon: keyof typeof Ionicons.glyphMap;
  tint: {
    light: string;
    dark: string;
  };
  iconColor: {
    light: string;
    dark: string;
  };
  imageSource?: ImageSourcePropType;
}

interface CategoryVisual {
  icon: keyof typeof Ionicons.glyphMap;
  tint: { light: string; dark: string };
  iconColor: { light: string; dark: string };
}

const CATEGORY_VISUALS: Record<RecipeCulinaryCategory, CategoryVisual> = {
  rice_beans: {
    icon: "nutrition-outline",
    tint: { light: "#ECFDF3", dark: "#172E20" },
    iconColor: { light: "#15803D", dark: "#4ADE80" },
  },
  breakfast: {
    icon: "sunny-outline",
    tint: { light: "#FEF3C7", dark: "#332614" },
    iconColor: { light: "#D97706", dark: "#FBBF24" },
  },
  soup_stew: {
    icon: "flame-outline",
    tint: { light: "#FFF1E6", dark: "#362218" },
    iconColor: { light: "#C2410C", dark: "#FB923C" },
  },
  protein_main: {
    icon: "restaurant-outline",
    tint: { light: "#F3F0FF", dark: "#282236" },
    iconColor: { light: "#6D28D9", dark: "#C4B5FD" },
  },
  pasta_quick: {
    icon: "flash-outline",
    tint: { light: "#FEF2F2", dark: "#341F1F" },
    iconColor: { light: "#B91C1C", dark: "#FCA5A5" },
  },
  salad_fresh: {
    icon: "leaf-outline",
    tint: { light: "#E6FAF5", dark: "#162E29" },
    iconColor: { light: "#0F766E", dark: "#5EEAD4" },
  },
};

/**
 * Optional local bundled asset overrides (by recipe.id).
 * Populate with static require(...) calls when local photography is added.
 */
const LOCAL_RECIPE_IMAGES: Partial<Record<string, ImageSourcePropType>> = {};

export function classifyRecipeCategory(recipe: Recipe): RecipeCulinaryCategory {
  const id = recipe.id.toLowerCase();
  const ingredientIds = new Set(recipe.ingredients.map((i) => i.ingredientId));

  if (id.includes("espageti") || ingredientIds.has("spaghetti")) {
    return "pasta_quick";
  }

  if (
    id.includes("soup") ||
    id.includes("bouyon") ||
    id.includes("legim") ||
    ingredientIds.has("squash")
  ) {
    return "soup_stew";
  }

  if (
    id.includes("salad") ||
    id.includes("peze_chou") ||
    (recipe.tags.includes("light") &&
      (ingredientIds.has("avocado") || ingredientIds.has("cabbage")) &&
      !ingredientIds.has("rice"))
  ) {
    return "salad_fresh";
  }

  if (
    id.includes("labouyi") ||
    id.includes("pen_") ||
    id.includes("omlet") ||
    (recipe.mealTypes.includes("breakfast") &&
      !recipe.mealTypes.includes("dinner"))
  ) {
    return "breakfast";
  }

  if (
    ingredientIds.has("chicken") ||
    ingredientIds.has("fish") ||
    ingredientIds.has("shrimp") ||
    ingredientIds.has("herring")
  ) {
    return "protein_main";
  }

  if (
    ingredientIds.has("rice") ||
    ingredientIds.has("black_beans") ||
    ingredientIds.has("red_beans") ||
    ingredientIds.has("cornmeal")
  ) {
    return "rice_beans";
  }

  if (recipe.mealTypes.includes("breakfast")) {
    return "breakfast";
  }

  return "rice_beans";
}

function resolveImageSource(recipe: Recipe): ImageSourcePropType | undefined {
  const { media, mediaBaseUrl } = APP_CONFIG.providers;
  const trimmedBase = mediaBaseUrl.trim().replace(/\/+$/, "");

  if ((media === "supabase" || media === "r2") && trimmedBase.length > 0) {
    return { uri: `${trimmedBase}/recipes/${recipe.id}.jpg` };
  }

  return LOCAL_RECIPE_IMAGES[recipe.id];
}

export function resolveRecipeCover(recipe: Recipe): ResolvedRecipeCover {
  const category = classifyRecipeCategory(recipe);
  const visual = CATEGORY_VISUALS[category];

  return {
    category,
    icon: visual.icon,
    tint: visual.tint,
    iconColor: visual.iconColor,
    imageSource: resolveImageSource(recipe),
  };
}
