import { APP_CONFIG } from "../../config/app.config";
import { getIngredientPriceHTG, RECIPES } from "../../data";
import { DietaryRestriction } from "../../store/useAppStore";
import {
    MealTag,
    PantryItem,
    ParsedQueryIntent,
    Recipe,
    RecipeRecommendation,
    UserNutritionProfile,
} from "../interfaces/types";

const NON_VEGETARIAN_IDS = new Set([
  "chicken",
  "fish",
  "herring",
  "sausage",
  "shrimp",
]);

export function isRecipeSafeForProfile(
  recipe: Recipe,
  restrictions: DietaryRestriction[],
): boolean {
  for (const r of restrictions) {
    if (r === "low_sodium") {
      if (!recipe.lowSodium) return false;
      continue;
    }
    if (r === "low_sugar") {
      if (!recipe.lowSugar) return false;
      continue;
    }
    if (r === "vegetarian") {
      const hasMeatOrFish = recipe.ingredients.some((i) =>
        NON_VEGETARIAN_IDS.has(i.ingredientId),
      );
      if (hasMeatOrFish) return false;
      continue;
    }
    if (recipe.allergens.includes(r)) {
      return false;
    }
  }
  return true;
}

export function estimateRecipeCostHTG(
  recipe: Recipe,
  localPriceMap: Record<string, number>,
  servingsOverride?: number,
): number {
  const scale = servingsOverride ? servingsOverride / recipe.servings : 1;
  const total = recipe.ingredients.reduce((sum, item) => {
    const unitPrice = getIngredientPriceHTG(item.ingredientId, localPriceMap);
    return sum + unitPrice * item.quantity * scale;
  }, 0);
  return Math.round(total);
}

export function recommendRecipes(params: {
  intent: ParsedQueryIntent;
  selectedTags?: MealTag[];
  pantry: PantryItem[];
  profile: UserNutritionProfile;
  localPriceMap: Record<string, number>;
  limit?: number;
}): RecipeRecommendation[] {
  const {
    intent,
    selectedTags = [],
    pantry,
    profile,
    localPriceMap,
    limit = APP_CONFIG.defaults.maxRecipeSuggestions,
  } = params;

  const availableIds = new Set<string>([
    ...pantry.map((p) => p.ingredientId),
    ...intent.mentionedIngredientIds,
  ]);
  const allDesiredTags = Array.from(
    new Set([...intent.desiredTags, ...selectedTags]),
  );

  const safeRecipes = RECIPES.filter((r) =>
    isRecipeSafeForProfile(r, profile.restrictions),
  );

  const scored: RecipeRecommendation[] = safeRecipes.map((recipe) => {
    const matchedIngredientIds = recipe.ingredients
      .filter((i) => availableIds.has(i.ingredientId))
      .map((i) => i.ingredientId);
    const missingIngredientIds = recipe.ingredients
      .filter((i) => !availableIds.has(i.ingredientId))
      .map((i) => i.ingredientId);

    const matchRatio =
      recipe.ingredients.length > 0
        ? matchedIngredientIds.length / recipe.ingredients.length
        : 0;

    const estimatedCostHTG = estimateRecipeCostHTG(recipe, localPriceMap);
    let score = matchRatio * 55;

    // Bonus for matching ingredients explicitly typed in the prompt
    const promptHits = recipe.ingredients.filter((i) =>
      intent.mentionedIngredientIds.includes(i.ingredientId),
    ).length;
    score += promptHits * 8;

    // Meal type match
    if (intent.mealType && recipe.mealTypes.includes(intent.mealType)) {
      score += 15;
    }

    // Tag matches
    const tagHits = allDesiredTags.filter((t) =>
      recipe.tags.includes(t),
    ).length;
    score += tagHits * 10;

    // Prep time fit
    if (intent.maxPrepMinutes) {
      score += recipe.prepMinutes <= intent.maxPrepMinutes ? 10 : -12;
    }

    // Budget fit
    const cap = intent.maxBudgetHTG ?? profile.dailyBudgetHTG;
    const costPerServing = estimatedCostHTG / recipe.servings;
    if (costPerServing <= cap * 0.45) {
      score += 8;
    } else if (costPerServing > cap) {
      score -= 10;
    }

    // Weight goal alignment
    if (profile.weightGoal === "lose" && recipe.caloriesPerServing <= 400)
      score += 8;
    if (profile.weightGoal === "gain" && recipe.caloriesPerServing >= 430)
      score += 8;
    if (profile.weightGoal === "maintain" && recipe.proteinGrams >= 14)
      score += 5;

    const htReasons: string[] = [
      `Ou gen ${matchedIngredientIds.length}/${recipe.ingredients.length} engredyan yo`,
      `${recipe.prepMinutes} minit`,
      `~${estimatedCostHTG} ${APP_CONFIG.currency.code}`,
    ];
    const frReasons: string[] = [
      `${matchedIngredientIds.length}/${recipe.ingredients.length} ingrédients disponibles`,
      `${recipe.prepMinutes} min`,
      `~${estimatedCostHTG} ${APP_CONFIG.currency.code}`,
    ];

    if (tagHits > 0) {
      htReasons.push("koresponn ak preferans ou");
      frReasons.push("correspond à vos préférences");
    }

    return {
      recipe,
      score: Math.round(score),
      matchedIngredientIds,
      missingIngredientIds,
      estimatedCostHTG,
      explanation: {
        ht: htReasons.join(" • "),
        fr: frReasons.join(" • "),
      },
    };
  });

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}
