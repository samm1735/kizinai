import { Ionicons } from "@expo/vector-icons";
import { ImageSourcePropType } from "react-native";
import { APP_CONFIG } from "../../config/app.config";
import { Ingredient, Recipe, SavedAIRecipe } from "../../core/interfaces/types";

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

export interface ResolvedIngredientVisual {
  category: Ingredient["category"];
  emoji: string;
  tint: {
    light: string;
    dark: string;
  };
  imageUrl?: string;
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

const INGREDIENT_CATEGORY_TINTS: Record<
  Ingredient["category"],
  { light: string; dark: string; fallbackEmoji: string }
> = {
  grain: { light: "#FEF3C7", dark: "#332614", fallbackEmoji: "🌾" },
  protein: { light: "#FFF1E6", dark: "#362218", fallbackEmoji: "🍗" },
  vegetable: { light: "#ECFDF3", dark: "#172E20", fallbackEmoji: "🥬" },
  fruit: { light: "#E6FAF5", dark: "#162E29", fallbackEmoji: "🍌" },
  dairy: { light: "#EFF6FF", dark: "#1B2838", fallbackEmoji: "🥛" },
  spice: { light: "#FEF2F2", dark: "#341F1F", fallbackEmoji: "🧄" },
  oil: { light: "#FEFCE8", dark: "#332E14", fallbackEmoji: "🫗" },
  other: { light: "#F4F6F5", dark: "#2A2723", fallbackEmoji: "🍽️" },
};

const INGREDIENT_EMOJIS: Partial<Record<string, string>> = {
  rice: "🍚",
  eggs: "🥚",
  tomato: "🍅",
  onion: "🧅",
  plantain: "🍌",
  fig: "🍌",
  black_beans: "🫘",
  red_beans: "🫘",
  cornmeal: "🌽",
  chicken: "🍗",
  fish: "🐟",
  herring: "🐟",
  sausage: "🌭",
  spaghetti: "🍝",
  bread: "🥖",
  sweet_potato: "🍠",
  avocado: "🥑",
  cabbage: "🥬",
  carrot: "🥕",
  eggplant: "🍆",
  spinach: "🥬",
  chayote: "🍐",
  squash: "🎃",
  garlic: "🧄",
  bell_pepper: "🫑",
  oil: "🫗",
  butter: "🧈",
  milk: "🥛",
  sugar: "🧂",
  salt: "🧂",
  tomato_paste: "🥫",
  lime: "🍋",
  peanut_butter: "🥜",
  oats: "🥣",
  flour: "🌾",
  shrimp: "🦐",
  malanga: "🥔",
  djon_djon: "🍄",
  lima_beans: "🫘",
  goat: "🍖",
  ground_beef: "🥩",
  codfish: "🐟",
  sour_orange: "🍊",
  scotch_bonnet: "🌶️",
  vinegar: "🫗",
  coconut_milk: "🥥",
  condensed_milk: "🥛",
  thyme: "🌿",
};

/**
 * Optional local bundled asset overrides (by recipe.id or ingredient.id).
 * Populate with static require(...) calls when local photography is added.
 */
const LOCAL_RECIPE_IMAGES: Partial<Record<string, ImageSourcePropType>> = {
  diri_kole_pwa_wouj: require("../../../assets/images/recipes/diri_kole_pwa_wouj.jpg"),
  diri_blan_sos_pwa_nwa: require("../../../assets/images/recipes/diri_blan_sos_pwa_nwa.jpg"),
  legim_ayisyen_senp: require("../../../assets/images/recipes/legim_ayisyen_senp.jpg"),
  // Uncomment once assets/images/recipes/diri_ak_djon_djon.jpg is exported:
  // diri_ak_djon_djon: require("../../../assets/images/recipes/diri_ak_djon_djon.jpg"),
};
const LOCAL_INGREDIENT_IMAGES: Partial<Record<string, ImageSourcePropType>> =
  {};

/**
 * Optional direct reference photo URLs (by recipe.id or ingredient.id).
 * Paste any public HTTPS photo URL to display it immediately; falls back
 * automatically to the offline culinary visual when offline or on error.
 */
export const RECIPE_REFERENCE_URLS: Partial<Record<string, string>> = {};
export const INGREDIENT_REFERENCE_URLS: Partial<Record<string, string>> = {};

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
    id.includes("pikliz") ||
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
    id.includes("dous_makos") ||
    (recipe.mealTypes.includes("breakfast") &&
      !recipe.mealTypes.includes("dinner"))
  ) {
    return "breakfast";
  }

  if (
    ingredientIds.has("chicken") ||
    ingredientIds.has("fish") ||
    ingredientIds.has("shrimp") ||
    ingredientIds.has("herring") ||
    ingredientIds.has("goat") ||
    ingredientIds.has("ground_beef") ||
    ingredientIds.has("codfish")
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

function resolveRecipeImageSource(
  recipe: Recipe,
): ImageSourcePropType | undefined {
  const { media, mediaBaseUrl } = APP_CONFIG.providers;
  const trimmedBase = mediaBaseUrl.trim().replace(/\/+$/, "");

  if ((media === "supabase" || media === "r2") && trimmedBase.length > 0) {
    return { uri: `${trimmedBase}/recipes/${recipe.id}.jpg` };
  }

  if (LOCAL_RECIPE_IMAGES[recipe.id]) {
    return LOCAL_RECIPE_IMAGES[recipe.id];
  }

  const refUrl = RECIPE_REFERENCE_URLS[recipe.id]?.trim();
  if (refUrl) {
    return { uri: refUrl };
  }

  return undefined;
}

export function resolveRecipeCover(recipe: Recipe): ResolvedRecipeCover {
  const category = classifyRecipeCategory(recipe);
  const visual = CATEGORY_VISUALS[category];

  return {
    category,
    icon: visual.icon,
    tint: visual.tint,
    iconColor: visual.iconColor,
    imageSource: resolveRecipeImageSource(recipe),
  };
}

export function savedAIRecipeToCoverRecipe(saved: SavedAIRecipe): Recipe {
  const lowered = `${saved.title.ht} ${saved.title.fr} ${saved.summary.ht} ${saved.summary.fr}`.toLowerCase();
  const pseudoId =
    lowered.includes("soup") || lowered.includes("bouyon")
      ? "soup_ai"
      : lowered.includes("espageti") ||
          lowered.includes("spaghetti") ||
          lowered.includes("pâtes")
        ? "espageti_ai"
        : lowered.includes("salad")
          ? "salad_ai"
          : lowered.includes("labouyi") ||
              lowered.includes("omlèt") ||
              lowered.includes("omelette") ||
              lowered.includes("dejene")
            ? "labouyi_ai"
            : saved.id;

  return {
    id: pseudoId,
    title: saved.title,
    description: saved.summary,
    mealTypes: ["lunch", "dinner"],
    tags: [],
    prepMinutes: saved.prepMinutes,
    servings: saved.servings,
    caloriesPerServing: 0,
    proteinGrams: 0,
    allergens: [],
    lowSodium: true,
    lowSugar: true,
    ingredients: [],
    steps: saved.steps,
  };
}

export function resolveIngredientVisual(
  ingredient: Ingredient,
): ResolvedIngredientVisual {
  const catStyle =
    INGREDIENT_CATEGORY_TINTS[ingredient.category] ??
    INGREDIENT_CATEGORY_TINTS.other;
  const emoji = INGREDIENT_EMOJIS[ingredient.id] ?? catStyle.fallbackEmoji;

  const { media, mediaBaseUrl } = APP_CONFIG.providers;
  const trimmedBase = mediaBaseUrl.trim().replace(/\/+$/, "");

  let imageUrl: string | undefined;
  let imageSource: ImageSourcePropType | undefined;

  if ((media === "supabase" || media === "r2") && trimmedBase.length > 0) {
    imageUrl = `${trimmedBase}/ingredients/${ingredient.id}.jpg`;
    imageSource = { uri: imageUrl };
  } else if (LOCAL_INGREDIENT_IMAGES[ingredient.id]) {
    imageSource = LOCAL_INGREDIENT_IMAGES[ingredient.id];
  } else {
    const refUrl = INGREDIENT_REFERENCE_URLS[ingredient.id]?.trim();
    if (refUrl) {
      imageUrl = refUrl;
      imageSource = { uri: refUrl };
    }
  }

  return {
    category: ingredient.category,
    emoji,
    tint: { light: catStyle.light, dark: catStyle.dark },
    imageUrl,
    imageSource,
  };
}
